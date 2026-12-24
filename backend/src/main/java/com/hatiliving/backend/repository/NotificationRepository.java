package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.NotificationEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<NotificationEntity, UUID> {
    List<NotificationEntity> findTop60ByUserIdOrderByCreatedAtDesc(UUID userId);
    long countByUserIdAndReadFalse(UUID userId);
    Optional<NotificationEntity> findByIdAndUserId(UUID id, UUID userId);
    boolean existsByUserIdAndEventKey(UUID userId, String eventKey);

    @Modifying
    @Query("delete from NotificationEntity n where n.href like concat('%ticket=', :visitIdStr, '%')")
    void deleteByTicketVisitId(@Param("visitIdStr") String visitIdStr);
}
