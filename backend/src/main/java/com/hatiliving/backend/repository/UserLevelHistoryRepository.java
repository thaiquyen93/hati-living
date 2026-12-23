package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.UserLevelHistoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface UserLevelHistoryRepository extends JpaRepository<UserLevelHistoryEntity, UUID> {
    List<UserLevelHistoryEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);
}
