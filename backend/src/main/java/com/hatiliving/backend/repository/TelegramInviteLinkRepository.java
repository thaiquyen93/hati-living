package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.TelegramInviteLinkEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TelegramInviteLinkRepository extends JpaRepository<TelegramInviteLinkEntity, UUID> {
    List<TelegramInviteLinkEntity> findByUserIdAndState(UUID userId, String state);
    Optional<TelegramInviteLinkEntity> findByInviteLink(String inviteLink);
}
