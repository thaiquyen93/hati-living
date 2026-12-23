package com.hatiliving.backend.security;

import java.util.UUID;

public record HatiPrincipal(
        UUID userId,
        String email,
        String userCode,
        String fullName,
        String role,
        boolean mustChangePassword
) {
    public boolean isAdmin() {
        return "admin".equals(role);
    }

    public boolean isSaler() {
        return "saler".equals(role);
    }

    public boolean isCtv() {
        return "ctv".equals(role);
    }
}
