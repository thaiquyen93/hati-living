package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.CommissionPolicyRuleEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface CommissionPolicyRuleRepository extends JpaRepository<CommissionPolicyRuleEntity, UUID> {
    List<CommissionPolicyRuleEntity> findByPolicyVersionId(UUID policyVersionId);
    List<CommissionPolicyRuleEntity> findByPolicyVersionIdAndLevelIdOrderByMinClosedDealsAsc(UUID policyVersionId, UUID levelId);
}
