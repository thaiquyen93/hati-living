package com.hatiliving.backend.repository;

import com.hatiliving.backend.entity.LandlordEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LandlordRepository extends JpaRepository<LandlordEntity, UUID> {
    Optional<LandlordEntity> findByPhone(String phone);
    List<LandlordEntity> findAllByOrderByFullNameAsc();
}
