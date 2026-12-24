package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.VisitEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface VisitRepository extends JpaRepository<VisitEntity, UUID> {
    List<VisitEntity> findAllByOrderByScheduledAtDesc();
    List<VisitEntity> findByCtvIdOrderByScheduledAtDesc(UUID ctvId);
    List<VisitEntity> findBySalerIdOrStatusOrderByScheduledAtDesc(UUID salerId, String status);
    long countByCtvIdAndStatusNot(UUID ctvId, String status);
    long countByCtvIdAndStatus(UUID ctvId, String status);
    boolean existsByRoomIdAndCustomerIdAndScheduledAtAndStatusNotAndIdNot(
            UUID roomId, UUID customerId, OffsetDateTime scheduledAt, String status, UUID id
    );

    @Query("select v.ctvId, count(v), sum(case when v.status = 'closed' then 1 else 0 end) from VisitEntity v where v.ctvId is not null and v.status <> 'cancelled' group by v.ctvId")
    List<Object[]> summarizeByCtv();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from VisitEntity v where v.id = :id")
    Optional<VisitEntity> findByIdForUpdate(@Param("id") UUID id);
}
