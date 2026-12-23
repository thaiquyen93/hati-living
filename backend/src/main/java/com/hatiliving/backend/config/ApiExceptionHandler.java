package com.hatiliving.backend.config;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.util.Map;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<Map<String, Object>> handleApi(ApiException ex) {
        return ResponseEntity.status(ex.getStatus()).body(Map.of(
                "error", ex.getCode(),
                "code", ex.getCode(),
                "message", ex.getMessage()
        ));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException ex) {
        String msg = ex.getBindingResult().getFieldErrors().stream()
                .findFirst()
                .map(fe -> fe.getField() + ": " + fe.getDefaultMessage())
                .orElse("Dữ liệu gửi lên không hợp lệ.");
        return ResponseEntity.badRequest().body(Map.of(
                "error", "invalid",
                "code", "invalid",
                "message", msg
        ));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> handleConflict(DataIntegrityViolationException ex) {
        String raw = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause().getMessage() : "";
        String code = "conflict";
        if (raw.contains("rooms_code_active_uq") || raw.contains("room_code")) {
            code = "duplicate_room_code";
        } else if (raw.contains("users_email_lower_uq")) {
            code = "email_exists";
        } else if (raw.contains("visits_no_dup_active_uq")) {
            code = "duplicate_visit";
        } else if (raw.contains("too_many_images")) {
            code = "too_many_images";
        }
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "error", code,
                "code", code,
                "message", "Xung đột dữ liệu: " + code
        ));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, Object>> handleUploadSize(MaxUploadSizeExceededException ex) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(Map.of(
                "error", "file_too_large",
                "code", "file_too_large",
                "message", "Tệp tải lên vượt quá dung lượng cho phép (tối đa 50 MB)."
        ));
    }
}
