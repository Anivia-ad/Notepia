package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AdminStatsTimelinePointVO {
    private LocalDate date;
    private Long newUsers;
    private Long newNotes;
    private Long newComments;
}
