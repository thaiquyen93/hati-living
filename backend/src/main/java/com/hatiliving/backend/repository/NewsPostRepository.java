package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.NewsPostEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface NewsPostRepository extends JpaRepository<NewsPostEntity, UUID> {
    List<NewsPostEntity> findAllByOrderByPinnedDescPriorityDescSortOrderAscCreatedAtDesc();
}
