package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.exception.InvalidRequestException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class VoucherQrServiceTest {

    private static final Instant NOW = Instant.parse("2026-10-26T04:00:00Z");
    private static final String SECRET = "unit-test-qr-secret-key-32-chars!";

    @Test
    void generateAndVerify_roundTripsValidSignedToken() {
        VoucherQrService service = new VoucherQrService(SECRET, Clock.fixed(NOW, ZoneOffset.UTC));

        VoucherQrService.QrPayload payload = service.generateToken("V-ABC1234567");
        assertEquals("V-ABC1234567", payload.voucherId());
        assertEquals(NOW.plusSeconds(3600), payload.expiresAt());
        assertEquals("V-ABC1234567", service.resolveAndVerifyCode(payload.token()));
    }

    @Test
    void resolveAndVerifyCode_acceptsPlainManualVoucherId() {
        VoucherQrService service = new VoucherQrService(SECRET, Clock.fixed(NOW, ZoneOffset.UTC));
        assertEquals("V-ABC1234567", service.resolveAndVerifyCode("  v-abc1234567 "));
    }

    @Test
    void resolveAndVerifyCode_rejectsExpiredToken() {
        VoucherQrService issuer = new VoucherQrService(SECRET, Clock.fixed(NOW, ZoneOffset.UTC));
        VoucherQrService verifier = new VoucherQrService(SECRET, Clock.fixed(NOW.plusSeconds(3601), ZoneOffset.UTC));

        String token = issuer.generateToken("V-ABC1234567").token();
        InvalidRequestException ex = assertThrows(InvalidRequestException.class,
                () -> verifier.resolveAndVerifyCode(token));
        assertTrue(ex.getMessage().toLowerCase().contains("expired"));
    }

    @Test
    void resolveAndVerifyCode_rejectsTamperedSignature() {
        VoucherQrService service = new VoucherQrService(SECRET, Clock.fixed(NOW, ZoneOffset.UTC));
        String token = service.generateToken("V-ABC1234567").token();
        String tampered = token.substring(0, token.length() - 4) + "dead";

        assertThrows(InvalidRequestException.class, () -> service.resolveAndVerifyCode(tampered));
    }

    @Test
    void resolveAndVerifyCode_rejectsBlankAndMalformedTokens() {
        VoucherQrService service = new VoucherQrService(SECRET, Clock.fixed(NOW, ZoneOffset.UTC));
        assertThrows(InvalidRequestException.class, () -> service.resolveAndVerifyCode("   "));
        assertThrows(InvalidRequestException.class, () -> service.resolveAndVerifyCode("only|two"));
        assertThrows(InvalidRequestException.class, () -> service.resolveAndVerifyCode("V-1|notanumber|sig"));
    }
}
