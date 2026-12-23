package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.RoomPrivateDetailEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface RoomPrivateDetailRepository extends JpaRepository<RoomPrivateDetailEntity, UUID> {}
