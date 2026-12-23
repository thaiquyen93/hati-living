package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.TelegramSettingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TelegramSettingRepository extends JpaRepository<TelegramSettingEntity, String> {}
