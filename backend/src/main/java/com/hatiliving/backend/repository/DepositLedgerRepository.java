package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.DepositLedgerEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface DepositLedgerRepository extends JpaRepository<DepositLedgerEntity, UUID> {
    List<DepositLedgerEntity> findByDepositIdAndVoidedAtIsNullOrderByPaidOnDesc(UUID depositId);
}
