package com.team2c.forklore.story;

import java.time.LocalDateTime;
import java.util.List;

/**
 * JSON shape returned for each story on the discovery page. It has no chapter content.
 *
 * @param ownerUsername the username of the story's owner
 * @param tags the names of the story's tags, sorted alphabetically
 */
public record StoryCard(
        Long id,
        String title,
        String description,
        String ownerUsername,
        List<String> tags,
        LocalDateTime updatedAt) {
}
