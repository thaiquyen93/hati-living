package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.RoomMediaEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface RoomMediaRepository extends JpaRepository<RoomMediaEntity, UUID> {
    List<RoomMediaEntity> findByRoomIdOrderByMediaTypeAscSortOrderAscCreatedAtAsc(UUID roomId);
    List<RoomMediaEntity> findByRoomIdInOrderBySortOrderAscCreatedAtAsc(List<UUID> roomIds);
    long countByRoomIdAndMediaType(UUID roomId, String mediaType);
    void deleteByRoomIdAndMediaType(UUID roomId, String mediaType);
}
