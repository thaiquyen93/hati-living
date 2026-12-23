package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.NewsAckEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.UUID;

public interface NewsAckRepository extends JpaRepository<NewsAckEntity, NewsAckEntity.AckKey> {
    List<NewsAckEntity> findByUserId(UUID userId);
    long countByPostId(UUID postId);

    @Query("select a.postId, count(a) from NewsAckEntity a group by a.postId")
    List<Object[]> countGroupedByPost();
}
