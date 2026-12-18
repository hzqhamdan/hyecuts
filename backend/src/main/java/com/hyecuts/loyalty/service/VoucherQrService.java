package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;

/**
 * Generates and verifies HMAC-SHA256 signed voucher QR tokens with a 60-minute
 * validity window (per updatedPRD.md Section 5.5) so screenshots expire.
 */
@Service
public class VoucherQrService {

    static final long WINDOW_SECONDS = 3600L; // 60 minutes

    private final byte[] secretBytes;
    private final Clock clock;

    @Autowired
    public VoucherQrService(
            @Value("${qr.secret:dev-qr-secret-key-for-local-development-only}") String qrSecret,
            Clock clock) {
        this.secretBytes = qrSecret.getBytes(StandardCharsets.UTF_8);
        this.clock = clock;
    }

    public record QrPayload(String voucherId, String token, Instant expiresAt) {}

    public QrPayload generateToken(String voucherId) {
        long expiresAtSec = clock.instant().getEpochSecond() + WINDOW_SECONDS;
        String sig = sign(voucherId + "|" + expiresAtSec);
        String token = voucherId + "|" + expiresAtSec + "|" + sig;
        return new QrPayload(voucherId, token, Instant.ofEpochSecond(expiresAtSec));
    }

    /**
     * Accepts either a signed QR payload ("V-XXXXXXXXXX|epochSec|hmacHex") or a
     * plain voucher code ("V-XXXXXXXXXX") entered manually by staff, returning
     * the normalized voucher ID if valid.
     */
    public String resolveAndVerifyCode(String rawInput) {
        if (rawInput == null || rawInput.isBlank()) {
            throw new InvalidRequestException("Voucher code is required.");
        }
        String trimmed = rawInput.trim();
        if (!trimmed.contains("|")) {
            return trimmed.toUpperCase();
        }
        String[] parts = trimmed.split("\\|");
        if (parts.length != 3) {
            throw new InvalidRequestException("Malformed QR voucher token.");
        }
        String voucherId = parts[0].trim();
        long expiresAtSec;
        try {
            expiresAtSec = Long.parseLong(parts[1].trim());
        } catch (NumberFormatException e) {
            throw new InvalidRequestException("Malformed QR voucher timestamp.");
        }
        if (clock.instant().getEpochSecond() > expiresAtSec) {
            throw new InvalidRequestException("QR code has expired. Ask the member to refresh their voucher.");
        }
        String expectedSig = sign(voucherId + "|" + expiresAtSec);
        boolean valid = MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                parts[2].trim().getBytes(StandardCharsets.UTF_8));
        if (!valid) {
            throw new InvalidRequestException("Invalid QR voucher signature.");
        }
        return voucherId.toUpperCase();
    }

    private String sign(String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secretBytes, "HmacSHA256"));
            byte[] raw = mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(raw);
        } catch (Exception e) {
            throw new IllegalStateException("Could not compute HMAC-SHA256 signature", e);
        }
    }
}
