package org.backend.service;

import org.backend.vo.MindmapResponse;

public interface AiMindmapService {
    MindmapResponse generateMindmap(Integer noteId);
}
