package org.backend.vo;


import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class UserProfileVO {
    private Integer userId;
    private String username;
    private String email;
    private String avatar;
    private String nickname;
    private String bio;
    private Integer role;
}
