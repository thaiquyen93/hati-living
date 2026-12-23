package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.PayrollSnapshotEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface PayrollSnapshotRepository extends JpaRepository<PayrollSnapshotEntity, UUID> {
    List<PayrollSnapshotEntity> findByPeriodId(UUID periodId);
}
