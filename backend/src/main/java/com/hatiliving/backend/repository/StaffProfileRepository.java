package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.StaffProfileEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface StaffProfileRepository extends JpaRepository<StaffProfileEntity, UUID> {
    long countByLevelId(UUID levelId);
}
