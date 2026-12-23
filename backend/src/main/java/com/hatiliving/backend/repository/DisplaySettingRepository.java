package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface DisplaySettingRepository extends JpaRepository<DisplaySettingEntity, String> {}
