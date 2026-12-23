package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BotChatRepository extends JpaRepository<BotChatEntity, String> {
    List<BotChatEntity> findAllByOrderByLastSeenDesc();
}
