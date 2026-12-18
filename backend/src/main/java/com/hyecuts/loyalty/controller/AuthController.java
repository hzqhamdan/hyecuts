package com.hyecuts.loyalty.controller;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import com.hyecuts.loyalty.exception.ResourceNotFoundException;
import com.hyecuts.loyalty.model.User;
import com.hyecuts.loyalty.repository.UserRepository;
import com.hyecuts.loyalty.security.JwtUtil;
import com.hyecuts.loyalty.security.OAuth2CodeExchangeService;
import com.hyecuts.loyalty.security.RateLimitGuard;
import com.hyecuts.loyalty.security.TokenRevocationService;
import com.hyecuts.loyalty.security.CustomUserDetails;
import com.hyecuts.loyalty.service.IdentifierAvailability;
import com.hyecuts.loyalty.web.RegisterRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.ZoneId;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthenticationManager authenticationManager;
    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final OAuth2CodeExchangeService oauth2CodeExchangeService;
    private final TokenRevocationService tokenRevocationService;
    private final RateLimitGuard rateLimitGuard;
    private final IdentifierAvailability identifierAvailability;

    public AuthController(AuthenticationManager authenticationManager,
                          JwtUtil jwtUtil,
                          UserRepository userRepository,
                          PasswordEncoder passwordEncoder,
                          OAuth2CodeExchangeService oauth2CodeExchangeService,
                          TokenRevocationService tokenRevocationService,
                          RateLimitGuard rateLimitGuard,
                          IdentifierAvailability identifierAvailability) {
        this.authenticationManager = authenticationManager;
        this.jwtUtil = jwtUtil;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.oauth2CodeExchangeService = oauth2CodeExchangeService;
        this.tokenRevocationService = tokenRevocationService;
        this.rateLimitGuard = rateLimitGuard;
        this.identifierAvailability = identifierAvailability;
    }

    /**
     * Login payload only. Kept intentionally permissive — see
     * {@link com.hyecuts.loyalty.web.RegisterRequest} for why the registration
     * rules must not be applied here. {@code @NotBlank} is safe because blank
     * credentials can never authenticate regardless of which accounts exist,
     * so it discloses nothing.
     */
    public static class AuthRequest {
        @jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Size(max = 255)
        public String username;

        @jakarta.validation.constraints.NotBlank
        public String password;
    }

    public static class OAuth2ExchangeRequest {
        public String code;
    }

    @GetMapping("/ping")
    public ResponseEntity<String> ping() {
        return ResponseEntity.ok("pong");
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody AuthRequest authRequest,
                                   HttpServletRequest httpRequest) {
        // getRemoteAddr() is the real client IP: server.forward-headers-strategy
        // is set to native, so Tomcat has already resolved X-Forwarded-For.
        String ip = httpRequest.getRemoteAddr();
        rateLimitGuard.checkLogin(ip, authRequest.username);

        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(authRequest.username, authRequest.password)
            );
        } catch (Exception e) {
            // Only failures cost budget — a user who signs in successfully
            // fifty times should never be throttled for it.
            rateLimitGuard.recordLoginFailure(ip, authRequest.username);
            return ResponseEntity.status(401).body("Invalid credentials");
        }

        // AUTH-027: use the account authentication just resolved. This used to look
        // the identifier up a second time, and that repeat lookup failed whenever the
        // identifier had become ambiguous.
        Object principalObject = authentication == null ? null : authentication.getPrincipal();
        if (!(principalObject instanceof CustomUserDetails principal)) {
            return ResponseEntity.status(401).body("Invalid credentials");
        }

        Optional<User> optUser = userRepository.findById(principal.getId());
        if (optUser.isPresent()) {
            User user = optUser.get();
            // The subject must be the stored email, never the identifier as typed:
            // JwtUtil.validateToken compares it to the account's current email on
            // every request, so "ALICE@X.COM" here would sign the user in and then
            // reject every request they make.
            final String jwt = jwtUtil.generateToken(principal.getUsername(), user.getId().toString());
            Map<String, Object> response = new HashMap<>();
            response.put("token", jwt);
            response.put("userId", user.getId().toString());
            response.put("role", user.getRole());
            response.put("username", user.getUsername() != null ? user.getUsername() : user.getEmail());
            return ResponseEntity.ok(response);
        }
        return ResponseEntity.status(404).body("User not found");
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request,
                                      HttpServletRequest httpRequest) {
        rateLimitGuard.checkAndConsumeRegistration(httpRequest.getRemoteAddr());

        // Already trimmed by RegisterRequest's constructor (AUTH-021), so
        // " a@b.c " and "a@b.c" collide here rather than creating two accounts.
        String identifier = request.username();

        // AUTH-022/027: case-insensitive, against both email and username. A
        // case-variant of an existing email, or somebody's username, would create an
        // account that sign-in can no longer tell apart from theirs.
        if (identifierAvailability.isTaken(identifier)) {
            return ResponseEntity.badRequest().body("Email or Username is already taken");
        }

        User newUser = new User();
        // Default both to the identifier provided
        newUser.setEmail(identifier);
        newUser.setUsername(identifier);
        newUser.setPasswordHash(passwordEncoder.encode(request.password()));
        newUser.setRole("ROLE_USER");
        if (Boolean.TRUE.equals(request.pdpaConsent())) {
            newUser.setPdpaConsentAt(LocalDateTime.now(ZoneId.of("Asia/Kuala_Lumpur")));
        }
        User savedUser = userRepository.save(newUser);

        final String jwt = jwtUtil.generateToken(identifier, savedUser.getId().toString());
        Map<String, Object> response = new HashMap<>();
        response.put("token", jwt);
        response.put("userId", savedUser.getId().toString());
        response.put("role", savedUser.getRole());
        response.put("username", savedUser.getUsername());

        return ResponseEntity.ok(response);
    }

    // Second half of the OAuth2 handoff: OAuth2LoginSuccessHandler redirects the
    // browser here with a short-lived one-time code instead of a JWT (see
    // OAuth2CodeExchangeService for why), and this exchanges it for the real
    // token over a normal POST body instead of a URL.
    @PostMapping("/oauth2/exchange")
    public ResponseEntity<?> exchangeOAuth2Code(@RequestBody OAuth2ExchangeRequest request) {
        Optional<UUID> userId = oauth2CodeExchangeService.consume(request.code);
        if (userId.isEmpty()) {
            return ResponseEntity.status(401).body("Invalid or expired code");
        }

        Optional<User> optUser = userRepository.findById(userId.get());
        if (optUser.isEmpty()) {
            return ResponseEntity.status(401).body("User not found");
        }

        User user = optUser.get();
        final String jwt = jwtUtil.generateToken(user.getEmail(), user.getId().toString());
        Map<String, Object> response = new HashMap<>();
        response.put("token", jwt);
        response.put("userId", user.getId().toString());
        response.put("role", user.getRole());
        response.put("username", user.getUsername() != null ? user.getUsername() : user.getEmail());
        return ResponseEntity.ok(response);
    }

    // Previously logout only cleared sessionStorage client-side — the JWT
    // itself stayed valid server-side for the rest of its 24h lifetime, so a
    // copied/stolen token kept working after "logout". This revokes it.
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        String authorizationHeader = request.getHeader("Authorization");
        if (authorizationHeader != null && authorizationHeader.startsWith("Bearer ")) {
            String jwt = authorizationHeader.substring(7);
            try {
                tokenRevocationService.revoke(jwtUtil.extractJti(jwt), jwtUtil.extractExpirationMillis(jwt));
            } catch (Exception e) {
                // Already malformed/expired — nothing meaningful to revoke.
            }
        }
        return ResponseEntity.noContent().build();
    }

    public record ChangePasswordRequest(
            @jakarta.validation.constraints.NotBlank(message = "Current password is required")
            String currentPassword,
            @jakarta.validation.constraints.NotBlank(message = "New password is required")
            @jakarta.validation.constraints.Size(min = 8, max = 72, message = "New password must be between 8 and 72 characters")
            String newPassword
    ) {}

    @PutMapping("/password")
    public ResponseEntity<Map<String, String>> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            @AuthenticationPrincipal CustomUserDetails principal) {
        User user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (user.getOauthProvider() != null) {
            throw new InvalidRequestException("Accounts signed in with " + user.getOauthProvider() + " cannot change password here.");
        }
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new InvalidRequestException("Current password is incorrect.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Password updated successfully."));
    }
}
