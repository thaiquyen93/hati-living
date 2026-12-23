package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.BuildingEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BuildingRepository extends JpaRepository<BuildingEntity, UUID> {
    Optional<BuildingEntity> findByCodeIgnoreCase(String code);
    List<BuildingEntity> findAllByOrderByCreatedAtDesc();
    List<BuildingEntity> findByArchivedFalseAndSingleRoomFalseOrderByNameAsc();
}
