package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.RoomEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RoomRepository extends JpaRepository<RoomEntity, UUID> {
    List<RoomEntity> findByDeletedAtIsNullOrderByCreatedAtDesc();
    List<RoomEntity> findByDeletedAtIsNotNullOrderByDeletedAtDesc();
    List<RoomEntity> findByBuildingIdAndDeletedAtIsNullOrderByFloorAscUnitLabelAscCreatedAtDesc(UUID buildingId);
    List<RoomEntity> findByStatusAndApprovalStatusAndDeletedAtIsNullOrderByCreatedAtDesc(String status, String approvalStatus);
    boolean existsByRoomCodeIgnoreCaseAndDeletedAtIsNull(String roomCode);
    boolean existsByRoomCodeIgnoreCaseAndDeletedAtIsNullAndIdNot(String roomCode, UUID id);
    long countByDeletedAtIsNullAndStatusAndApprovalStatus(String status, String approvalStatus);
    long countByDeletedAtIsNullAndApprovalStatus(String approvalStatus);
    long countByDeletedAtIsNullAndStatus(String status);
    List<RoomEntity> findByBuildingIdAndDeletedAtIsNull(UUID buildingId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from RoomEntity r where r.id = :id")
    Optional<RoomEntity> findByIdForUpdate(@Param("id") UUID id);
}
