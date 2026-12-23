package com.hatiliving.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class HatiBackendApplication {
    public static void main(String[] args) {
        SpringApplication.run(HatiBackendApplication.class, args);
    }
}
