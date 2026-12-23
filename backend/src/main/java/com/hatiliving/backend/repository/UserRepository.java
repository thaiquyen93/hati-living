package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {
    Optional<UserEntity> findByEmailIgnoreCase(String email);
    Optional<UserEntity> findByEmailIgnoreCaseAndDeletedAtIsNull(String email);
    Optional<UserEntity> findByTelegramUserIdAndDeletedAtIsNull(Long telegramUserId);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCaseAndDeletedAtIsNull(String email);
    List<UserEntity> findByRoleOrderByFullNameAsc(String role);
    List<UserEntity> findByRoleInAndActiveTrueOrderByFullNameAsc(List<String> roles);
    long countByRoleAndActiveTrue(String role);
    long countByRoleAndActiveTrueAndDeletedAtIsNull(String role);
    List<UserEntity> findAllByOrderByCreatedAtDesc();
    List<UserEntity> findByDeletedAtIsNullOrderByCreatedAtDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from UserEntity u where u.id = :id")
    Optional<UserEntity> findByIdForUpdate(@Param("id") UUID id);
}
