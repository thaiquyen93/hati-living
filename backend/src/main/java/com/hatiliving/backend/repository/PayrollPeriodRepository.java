package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.*;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PayrollPeriodRepository extends JpaRepository<PayrollPeriodEntity, UUID> {
    List<PayrollPeriodEntity> findAllByOrderByPeriodMonthDesc();
    Optional<PayrollPeriodEntity> findByPeriodMonth(LocalDate periodMonth);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PayrollPeriodEntity p where p.id = :id")
    Optional<PayrollPeriodEntity> findByIdForUpdate(@Param("id") UUID id);
}
