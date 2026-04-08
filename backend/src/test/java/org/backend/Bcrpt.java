package org.backend;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;

@SpringBootTest
public class Bcrpt {
    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void encodePasswords() {
        System.out.println(passwordEncoder.encode("1111"));
        System.out.println(passwordEncoder.encode("1234"));
        System.out.println(passwordEncoder.encode("1234"));
    }
}
