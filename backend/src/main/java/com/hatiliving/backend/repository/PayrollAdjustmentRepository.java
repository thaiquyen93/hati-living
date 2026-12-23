package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.PayrollAdjustmentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface PayrollAdjustmentRepository extends JpaRepository<PayrollAdjustmentEntity, UUID> {
    List<PayrollAdjustmentEntity> findByPeriodIdAndVoidedAtIsNull(UUID periodId);
}
