package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.StaffBannerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface StaffBannerRepository extends JpaRepository<StaffBannerEntity, UUID> {
    List<StaffBannerEntity> findByActiveTrueOrderBySortOrderAscCreatedAtDesc();
    List<StaffBannerEntity> findAllByOrderBySortOrderAscCreatedAtDesc();
}
