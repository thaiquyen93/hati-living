package com.hatiliving.backend.service;

import com.hatiliving.backend.config.ApiException;
import com.hatiliving.backend.entity.RoomEntity;
import com.hatiliving.backend.entity.RoomMediaEntity;
import com.hatiliving.backend.entity.StaffBannerEntity;
import com.hatiliving.backend.entity.UserEntity;
import com.hatiliving.backend.repository.RoomMediaRepository;
import com.hatiliving.backend.repository.RoomRepository;
import com.hatiliving.backend.repository.StaffBannerRepository;
import com.hatiliving.backend.repository.UserRepository;
import com.hatiliving.backend.security.AuthPrincipalCache;
import com.hatiliving.backend.security.HatiPrincipal;
import com.hatiliving.backend.storage.MediaStorageService;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.*;

@Service
public class RoomMediaService {
    private static final Set<String> IMAGE_MIMES = Set.of("image/jpeg", "image/png", "image/webp");
    private static final Set<String> VIDEO_MIMES = Set.of("video/mp4", "video/webm");
    private static final long MAX_BYTES = 52_428_800L; // 50 MB

    private final RoomRepository roomRepo;
    private final RoomMediaRepository mediaRepo;
    private final UserRepository userRepo;
    private final StaffBannerRepository bannerRepo;
    private final MediaStorageService storage;
    private final AuthPrincipalCache authCache;

    public RoomMediaService(RoomRepository roomRepo, RoomMediaRepository mediaRepo,
                            UserRepository userRepo, StaffBannerRepository bannerRepo,
                            MediaStorageService storage, AuthPrincipalCache authCache) {
        this.roomRepo = roomRepo;
        this.mediaRepo = mediaRepo;
        this.userRepo = userRepo;
        this.bannerRepo = bannerRepo;
        this.storage = storage;
        this.authCache = authCache;
    }

    @Transactional
    public Map<String, Object> uploadRoomMedia(HatiPrincipal actor, UUID roomId, MultipartFile file,
                                              String requestedType, boolean asCover) {
        if (!actor.isAdmin() && !actor.isSaler() && !actor.isCtv()) {
            throw ApiException.forbidden("forbidden", "Chỉ Admin, Saler hoặc CTV được tải media phòng.");
        }
        RoomEntity room = roomRepo.findById(roomId).filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));
        if (!actor.isAdmin() && !room.getCreatedBy().equals(actor.userId())) {
            throw ApiException.forbidden("forbidden", "Bạn chỉ được tải media cho phòng mình đăng.");
        }

        if (file == null || file.isEmpty() || file.getSize() > MAX_BYTES) {
            throw ApiException.badRequest("invalid_file", "Tệp trống hoặc vượt quá 50 MB.");
        }
        String mime = file.getContentType() == null ? "" : file.getContentType().toLowerCase().split(";")[0].trim();
        String mediaType = "video".equalsIgnoreCase(requestedType) || VIDEO_MIMES.contains(mime) ? "video" : "image";
        if ("image".equals(mediaType) && !IMAGE_MIMES.contains(mime)) {
            throw ApiException.badRequest("invalid_mime", "Ảnh chỉ hỗ trợ JPG, PNG hoặc WEBP.");
        }
        if ("video".equals(mediaType) && !VIDEO_MIMES.contains(mime)) {
            throw ApiException.badRequest("invalid_mime", "Video chỉ hỗ trợ MP4 hoặc WEBM.");
        }

        if ("image".equals(mediaType)) {
            if (mediaRepo.countByRoomIdAndMediaType(roomId, "image") >= 10) {
                throw ApiException.badRequest("too_many_images", "Mỗi phòng tối đa 10 ảnh.");
            }
        } else {
            if (mediaRepo.countByRoomIdAndMediaType(roomId, "video") >= 1) {
                mediaRepo.findByRoomIdOrderByMediaTypeAscSortOrderAscCreatedAtAsc(roomId).stream()
                        .filter(m -> "video".equals(m.getMediaType()))
                        .forEach(m -> { storage.delete(m.getStoragePath()); mediaRepo.delete(m); });
            }
        }

        String ext = extensionOf(mime);
        String storagePath = "rooms/" + roomId + "/" + UUID.randomUUID() + "." + ext;
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw ApiException.badRequest("read_failed", "Không thể đọc nội dung tệp tải lên.");
        }
        storage.put(storagePath, bytes, mime);

        List<RoomMediaEntity> existing = mediaRepo.findByRoomIdOrderByMediaTypeAscSortOrderAscCreatedAtAsc(roomId);
        int nextOrder = existing.size();
        boolean makeCover = "image".equals(mediaType) && (asCover || existing.stream().noneMatch(RoomMediaEntity::isCover));
        if (makeCover) {
            existing.stream().filter(RoomMediaEntity::isCover).forEach(m -> {
                m.setCover(false);
                mediaRepo.save(m);
            });
        }

        RoomMediaEntity entity = new RoomMediaEntity();
        entity.setRoomId(roomId);
        entity.setMediaType(mediaType);
        entity.setStoragePath(storagePath);
        entity.setMimeType(mime);
        entity.setFileSize(bytes.length);
        entity.setSortOrder(nextOrder);
        entity.setCover(makeCover);
        entity.setUploadedBy(actor.userId());
        entity = mediaRepo.save(entity);

        return Map.of(
                "id", entity.getId(),
                "media_type", entity.getMediaType(),
                "mime_type", entity.getMimeType(),
                "is_cover", entity.isCover(),
                "url", "/api/v1/media/files/" + entity.getId()
        );
    }

    @Transactional
    public void deleteRoomMedia(HatiPrincipal actor, UUID mediaId) {
        if (!actor.isAdmin() && !actor.isSaler() && !actor.isCtv()) throw ApiException.forbidden("forbidden", "Không có quyền xóa.");
        RoomMediaEntity media = mediaRepo.findById(mediaId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy media."));
        RoomEntity room = roomRepo.findById(media.getRoomId()).orElse(null);
        if (!actor.isAdmin() && (room == null || !room.getCreatedBy().equals(actor.userId()))) {
            throw ApiException.forbidden("forbidden", "Không có quyền xóa media này.");
        }
        storage.delete(media.getStoragePath());
        mediaRepo.delete(media);
    }

    public ResponseEntity<InputStreamResource> streamRoomMedia(HatiPrincipal actor, UUID mediaId) {
        RoomMediaEntity media = mediaRepo.findById(mediaId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy media."));
        RoomEntity room = roomRepo.findById(media.getRoomId())
                .filter(r -> r.getDeletedAt() == null)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy phòng."));

        if (actor.isCtv() && (!"approved".equals(room.getApprovalStatus()) || !"available".equals(room.getStatus()))
                && !room.getCreatedBy().equals(actor.userId())) {
            throw ApiException.forbidden("forbidden", "Bạn không có quyền xem media phòng này.");
        }
        if (actor.isSaler() && !"approved".equals(room.getApprovalStatus()) && !room.getCreatedBy().equals(actor.userId())) {
            throw ApiException.forbidden("forbidden", "Bạn không có quyền xem media phòng này.");
        }

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(media.getMimeType()))
                .header("Cache-Control", "private, max-age=300")
                .body(new InputStreamResource(storage.get(media.getStoragePath())));
    }

    @Transactional
    public Map<String, Object> uploadAvatar(HatiPrincipal actor, MultipartFile file) {
        if (file == null || file.isEmpty() || file.getSize() > 5_242_880L) {
            throw ApiException.badRequest("invalid_file", "Ảnh đại diện tối đa 5 MB.");
        }
        String mime = file.getContentType() == null ? "" : file.getContentType().toLowerCase().split(";")[0].trim();
        if (!IMAGE_MIMES.contains(mime)) {
            throw ApiException.badRequest("invalid_mime", "Ảnh đại diện chỉ hỗ trợ JPG, PNG, WEBP.");
        }
        UserEntity user = userRepo.findByIdForUpdate(actor.userId())
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tài khoản."));
        if (user.getAvatarPath() != null) {
            storage.delete(user.getAvatarPath());
        }
        String path = "avatars/" + actor.userId() + "/" + UUID.randomUUID() + "." + extensionOf(mime);
        try {
            storage.put(path, file.getBytes(), mime);
        } catch (IOException e) {
            throw ApiException.badRequest("read_failed", "Không đọc được ảnh đại diện.");
        }
        user.setAvatarPath(path);
        userRepo.save(user);
        authCache.evict(actor.userId());
        return Map.of("ok", true, "url", "/api/v1/media/avatar/" + user.getId());
    }

    @Transactional
    public Map<String, Object> uploadBannerImage(HatiPrincipal admin, UUID bannerId, MultipartFile file) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được tải ảnh banner.");
        if (file == null || file.isEmpty() || file.getSize() > 10_485_760L) {
            throw ApiException.badRequest("invalid_file", "Ảnh banner trống hoặc vượt quá 10 MB.");
        }
        String mime = file.getContentType() == null ? "" : file.getContentType().toLowerCase().split(";")[0].trim();
        if (!IMAGE_MIMES.contains(mime)) {
            throw ApiException.badRequest("invalid_mime", "Ảnh banner chỉ hỗ trợ JPG, PNG hoặc WEBP.");
        }
        StaffBannerEntity banner = bannerRepo.findById(bannerId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy banner."));
        if (banner.getImagePath() != null && !banner.getImagePath().isBlank()) {
            try { storage.delete(banner.getImagePath()); } catch (Exception ignored) {}
        }
        String path = "banners/" + bannerId + "/" + UUID.randomUUID() + "." + extensionOf(mime);
        try {
            storage.put(path, file.getBytes(), mime);
        } catch (IOException e) {
            throw ApiException.badRequest("read_failed", "Không thể đọc ảnh banner.");
        }
        banner.setImagePath(path);
        banner.setImageMime(mime);
        banner = bannerRepo.save(banner);
        long v = banner.getUpdatedAt() != null ? banner.getUpdatedAt().toEpochSecond() : System.currentTimeMillis() / 1000;
        return Map.of("ok", true, "image_url", "/api/v1/media/banners/" + banner.getId() + "?v=" + v);
    }

    @Transactional
    public void deleteBannerImage(HatiPrincipal admin, UUID bannerId) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được xóa ảnh banner.");
        StaffBannerEntity banner = bannerRepo.findById(bannerId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy banner."));
        if (banner.getImagePath() != null && !banner.getImagePath().isBlank()) {
            try { storage.delete(banner.getImagePath()); } catch (Exception ignored) {}
        }
        banner.setImagePath(null);
        banner.setImageMime(null);
        bannerRepo.save(banner);
    }

    public ResponseEntity<InputStreamResource> streamBannerImage(UUID bannerId) {
        StaffBannerEntity banner = bannerRepo.findById(bannerId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy banner."));
        if (banner.getImagePath() == null || banner.getImagePath().isBlank()) {
            throw ApiException.notFound("not_found", "Banner chưa có ảnh.");
        }
        String mime = banner.getImageMime() != null && !banner.getImageMime().isBlank() ? banner.getImageMime() : "image/jpeg";
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(mime))
                .header("Cache-Control", "private, max-age=300")
                .body(new InputStreamResource(storage.get(banner.getImagePath())));
    }

    public Map<String, Object> uploadNewsImage(HatiPrincipal admin, MultipartFile file) {
        if (!admin.isAdmin()) throw ApiException.forbidden("forbidden", "Chỉ Admin được tải ảnh bản tin.");
        if (file == null || file.isEmpty() || file.getSize() > 10_485_760L) {
            throw ApiException.badRequest("invalid_file", "Ảnh bản tin trống hoặc vượt quá 10 MB.");
        }
        String mime = file.getContentType() == null ? "" : file.getContentType().toLowerCase().split(";")[0].trim();
        if (!IMAGE_MIMES.contains(mime)) {
            throw ApiException.badRequest("invalid_mime", "Ảnh chỉ hỗ trợ JPG, PNG hoặc WEBP.");
        }
        String fileName = UUID.randomUUID() + "." + extensionOf(mime);
        String storagePath = "news/" + fileName;
        try {
            storage.put(storagePath, file.getBytes(), mime);
        } catch (IOException e) {
            throw ApiException.badRequest("read_failed", "Không thể đọc ảnh tải lên.");
        }
        return Map.of("ok", true, "url", "/api/v1/media/news-file/" + fileName);
    }

    public ResponseEntity<InputStreamResource> streamNewsImage(String fileName) {
        if (fileName == null || !fileName.matches("^[A-Za-z0-9-]+\\.(jpg|png|webp)$")) {
            throw ApiException.badRequest("invalid_path", "Tên tệp không hợp lệ.");
        }
        MediaType mt = fileName.endsWith(".png") ? MediaType.IMAGE_PNG
                : fileName.endsWith(".webp") ? MediaType.parseMediaType("image/webp")
                : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok()
                .contentType(mt)
                .header("Cache-Control", "private, max-age=300")
                .body(new InputStreamResource(storage.get("news/" + fileName)));
    }

    public ResponseEntity<InputStreamResource> streamAvatar(UUID userId) {
        UserEntity user = userRepo.findById(userId)
                .orElseThrow(() -> ApiException.notFound("not_found", "Không tìm thấy tài khoản."));
        if (user.getAvatarPath() == null || user.getAvatarPath().isBlank()) {
            throw ApiException.notFound("not_found", "Chưa có ảnh đại diện.");
        }
        String lower = user.getAvatarPath().toLowerCase();
        MediaType mt = lower.endsWith(".png") ? MediaType.IMAGE_PNG : lower.endsWith(".webp") ? MediaType.parseMediaType("image/webp") : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok()
                .contentType(mt)
                .header("Cache-Control", "private, max-age=300")
                .body(new InputStreamResource(storage.get(user.getAvatarPath())));
    }

    private String extensionOf(String mime) {
        return switch (mime) {
            case "image/png" -> "png";
            case "image/webp" -> "webp";
            case "video/mp4" -> "mp4";
            case "video/webm" -> "webm";
            default -> "jpg";
        };
    }
}
