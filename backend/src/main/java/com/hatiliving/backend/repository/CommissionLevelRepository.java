package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CommissionLevelRepository extends JpaRepository<CommissionLevelEntity, UUID> {
    List<CommissionLevelEntity> findAllByOrderByRoleAscSortOrderAsc();
    List<CommissionLevelEntity> findByActiveTrueOrderByRoleAscSortOrderAsc();
    List<CommissionLevelEntity> findByRoleAndActiveTrueOrderBySortOrderAsc(String role);
    Optional<CommissionLevelEntity> findFirstByRoleAndActiveTrueOrderBySortOrderAsc(String role);
    boolean existsByCodeIgnoreCase(String code);
    boolean existsByCodeIgnoreCaseAndIdNot(String code, UUID id);
}
