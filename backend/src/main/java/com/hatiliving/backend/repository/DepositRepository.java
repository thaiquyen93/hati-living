package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.DepositEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DepositRepository extends JpaRepository<DepositEntity, UUID> {
    Optional<DepositEntity> findByVisitId(UUID visitId);
    List<DepositEntity> findAllByOrderByDealDateDescCreatedAtDesc();
    List<DepositEntity> findByDealDateGreaterThanEqualAndDealDateLessThanOrderByDealDateDescCreatedAtDesc(LocalDate from, LocalDate to);
    List<DepositEntity> findByVisitIdInOrderByDealDateDescCreatedAtDesc(List<UUID> visitIds);
    boolean existsByVisitIdInAndStatusInAndIdNot(List<UUID> visitIds, List<String> statuses, UUID excludeId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from DepositEntity d where d.id = :id")
    Optional<DepositEntity> findByIdForUpdate(@Param("id") UUID id);
}
