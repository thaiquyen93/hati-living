package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.TelegramOutboxEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TelegramOutboxRepository extends JpaRepository<TelegramOutboxEntity, Long> {
    List<TelegramOutboxEntity> findByStateInAndDueAtLessThanEqualOrderByIdAsc(List<String> states, OffsetDateTime dueAt, Pageable pageable);
    Optional<TelegramOutboxEntity> findTopByVisitIdOrderByIdDesc(UUID visitId);
    List<TelegramOutboxEntity> findByVisitIdIn(List<UUID> visitIds);
}
