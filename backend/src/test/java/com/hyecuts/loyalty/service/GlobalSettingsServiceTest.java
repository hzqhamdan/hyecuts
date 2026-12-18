package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.model.GlobalSettings;
import com.hyecuts.loyalty.repository.GlobalSettingsRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class GlobalSettingsServiceTest {

    @Mock private GlobalSettingsRepository repository;
    @InjectMocks private GlobalSettingsService service;

    @Test
    void defaultsMatchTierSystemAndPolicy() {
        when(repository.findById("POINTS_PER_MYR")).thenReturn(Optional.empty());
        when(repository.findById("SEASONAL_MULTIPLIER")).thenReturn(Optional.empty());
        when(repository.findById("BIRTHDAY_BONUS_POINTS")).thenReturn(Optional.empty());
        when(repository.findById("INSIDER_BONUS_PERCENT")).thenReturn(Optional.empty());
        when(repository.findById("REVIEW_BONUS_POINTS")).thenReturn(Optional.empty());

        assertEquals(1, service.getPointsPerMyr());
        assertEquals(0, BigDecimal.ONE.compareTo(service.getSeasonalMultiplier()));
        assertEquals(100, service.getBirthdayBonusPoints());
        assertEquals(10, service.getInsiderBonusPercent());
        assertEquals(25, service.getReviewBonusPoints());
    }

    @Test
    void malformedOrNonPositiveValuesFallBackSafely() {
        when(repository.findById("POINTS_PER_MYR")).thenReturn(Optional.of(new GlobalSettings("POINTS_PER_MYR", "abc", "")));
        when(repository.findById("SEASONAL_MULTIPLIER")).thenReturn(Optional.of(new GlobalSettings("SEASONAL_MULTIPLIER", "-2.5", "")));
        when(repository.findById("REVIEW_BONUS_POINTS")).thenReturn(Optional.of(new GlobalSettings("REVIEW_BONUS_POINTS", "-10", "")));

        assertEquals(1, service.getPointsPerMyr());
        assertEquals(BigDecimal.ONE, service.getSeasonalMultiplier());
        assertEquals(0, service.getReviewBonusPoints());
    }

    @Test
    void readsValidSeasonalMultiplier() {
        when(repository.findById("SEASONAL_MULTIPLIER"))
                .thenReturn(Optional.of(new GlobalSettings("SEASONAL_MULTIPLIER", "1.5", "")));
        assertEquals(new BigDecimal("1.5"), service.getSeasonalMultiplier());
    }
}
