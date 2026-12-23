package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.AccountLockEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface AccountLockRepository extends JpaRepository<AccountLockEntity, UUID> {}
