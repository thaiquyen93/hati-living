package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.PayrollPaymentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface PayrollPaymentRepository extends JpaRepository<PayrollPaymentEntity, UUID> {
    List<PayrollPaymentEntity> findByPeriodIdAndVoidedAtIsNull(UUID periodId);
}
