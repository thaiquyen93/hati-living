package com.hatiliving.backend.controller;

import com.hatiliving.backend.security.AuthUtils;
import com.hatiliving.backend.service.AuthService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody Map<String, String> body, HttpServletResponse res) {
        return authService.login(body.get("email"), body.get("password"), res);
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(HttpServletResponse res) {
        authService.logout(res);
        return Map.of("ok", true);
    }

    @GetMapping("/me")
    public Map<String, Object> me() {
        return authService.me(AuthUtils.current());
    }

    @PostMapping("/change-password")
    public Map<String, Object> changePassword(@RequestBody Map<String, String> body) {
        return authService.changePassword(AuthUtils.current(), body.get("currentPassword"), body.get("newPassword"));
    }
}
