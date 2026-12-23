package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.RoomDeleteRequestEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RoomDeleteRequestRepository extends JpaRepository<RoomDeleteRequestEntity, UUID> {
    Optional<RoomDeleteRequestEntity> findFirstByRoomIdAndStatusOrderByRequestedAtDesc(UUID roomId, String status);
    List<RoomDeleteRequestEntity> findAllByOrderByRequestedAtDesc();
}
