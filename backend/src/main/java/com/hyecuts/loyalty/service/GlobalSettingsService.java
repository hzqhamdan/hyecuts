package com.hyecuts.loyalty.service;

import com.hyecuts.loyalty.model.GlobalSettings;
import com.hyecuts.loyalty.repository.GlobalSettingsRepository;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.Optional;

@Service
public class GlobalSettingsService {

    private final GlobalSettingsRepository repository;

    public GlobalSettingsService(GlobalSettingsRepository repository) {
        this.repository = repository;
    }

    public String getSettingValue(String key, String defaultValue) {
        Optional<GlobalSettings> setting = repository.findById(key);
        return setting.map(GlobalSettings::getValue).orElse(defaultValue);
    }

    public int getPointsPerMyr() {
        try {
            return Integer.parseInt(getSettingValue("POINTS_PER_MYR", "1"));
        } catch (NumberFormatException e) {
            return 1;
        }
    }

    public BigDecimal getSeasonalMultiplier() {
        try {
            BigDecimal val = new BigDecimal(getSettingValue("SEASONAL_MULTIPLIER", "1.0"));
            return val.compareTo(BigDecimal.ZERO) > 0 ? val : BigDecimal.ONE;
        } catch (NumberFormatException e) {
            return BigDecimal.ONE;
        }
    }

    public int getReviewBonusPoints() {
        try {
            int val = Integer.parseInt(getSettingValue("REVIEW_BONUS_POINTS", "25"));
            return Math.max(0, val);
        } catch (NumberFormatException e) {
            return 25;
        }
    }

    public int getBirthdayBonusPoints() {
        try {
            return Integer.parseInt(getSettingValue("BIRTHDAY_BONUS_POINTS", "100"));
        } catch (NumberFormatException e) {
            return 100;
        }
    }

    public int getInsiderBonusPercent() {
        try {
            return Integer.parseInt(getSettingValue("INSIDER_BONUS_PERCENT", "10"));
        } catch (NumberFormatException e) {
            return 10;
        }
    }

    public GlobalSettings saveSetting(String key, String value, String description) {
        GlobalSettings setting = repository.findById(key).orElse(new GlobalSettings(key, value, description));
        setting.setValue(value);
        setting.setDescription(description);
        return repository.save(setting);
    }
}
