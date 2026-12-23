package com.hatiliving.backend.controller;

import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.RoomMediaService;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/media")
public class MediaController {
    private final RoomMediaService mediaService;

    public MediaController(RoomMediaService mediaService) {
        this.mediaService = mediaService;
    }

    @PostMapping("/rooms/{roomId}")
    public Map<String, Object> uploadRoomMedia(@PathVariable UUID roomId,
                                               @RequestParam("file") MultipartFile file,
                                               @RequestParam(defaultValue = "image") String type,
                                               @RequestParam(defaultValue = "false") boolean cover) {
        return mediaService.uploadRoomMedia(AuthUtils.requireRoles("admin", "saler", "ctv"), roomId, file, type, cover);
    }

    @DeleteMapping("/files/{mediaId}")
    public Map<String, Object> deleteRoomMedia(@PathVariable UUID mediaId) {
        mediaService.deleteRoomMedia(AuthUtils.requireRoles("admin", "saler", "ctv"), mediaId);
        return Map.of("ok", true);
    }

    @GetMapping("/files/{mediaId}")
    public ResponseEntity<InputStreamResource> getRoomMedia(@PathVariable UUID mediaId) {
        return mediaService.streamRoomMedia(AuthUtils.current(), mediaId);
    }

    @PostMapping("/avatar")
    public Map<String, Object> uploadAvatar(@RequestParam("file") MultipartFile file) {
        return mediaService.uploadAvatar(AuthUtils.current(), file);
    }

    @GetMapping("/avatar/{userId}")
    public ResponseEntity<InputStreamResource> getAvatar(@PathVariable UUID userId) {
        AuthUtils.current();
        return mediaService.streamAvatar(userId);
    }

    @PostMapping("/banners/{bannerId}")
    public Map<String, Object> uploadBannerImage(@PathVariable UUID bannerId, @RequestParam("file") MultipartFile file) {
        return mediaService.uploadBannerImage(AuthUtils.requireRoles("admin"), bannerId, file);
    }

    @DeleteMapping("/banners/{bannerId}")
    public Map<String, Object> deleteBannerImage(@PathVariable UUID bannerId) {
        mediaService.deleteBannerImage(AuthUtils.requireRoles("admin"), bannerId);
        return Map.of("ok", true);
    }

    @GetMapping("/banners/{bannerId}")
    public ResponseEntity<InputStreamResource> getBannerImage(@PathVariable UUID bannerId) {
        AuthUtils.current();
        return mediaService.streamBannerImage(bannerId);
    }

    @PostMapping("/news")
    public Map<String, Object> uploadNewsImage(@RequestParam("file") MultipartFile file) {
        return mediaService.uploadNewsImage(AuthUtils.requireRoles("admin"), file);
    }

    @GetMapping("/news-file/{fileName}")
    public ResponseEntity<InputStreamResource> getNewsImage(@PathVariable String fileName) {
        AuthUtils.current();
        return mediaService.streamNewsImage(fileName);
    }
}
