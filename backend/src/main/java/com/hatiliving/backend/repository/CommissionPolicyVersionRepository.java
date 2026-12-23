package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.CommissionPolicyVersionEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CommissionPolicyVersionRepository extends JpaRepository<CommissionPolicyVersionEntity, UUID> {
    List<CommissionPolicyVersionEntity> findAllByOrderByVersionNoDesc();
    Optional<CommissionPolicyVersionEntity> findFirstByStatus(String status);
    @Query("select coalesce(max(p.versionNo), 0) from CommissionPolicyVersionEntity p")
    int findMaxVersionNo();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from CommissionPolicyVersionEntity p where p.id = :id")
    Optional<CommissionPolicyVersionEntity> findByIdForUpdate(@Param("id") UUID id);
}
