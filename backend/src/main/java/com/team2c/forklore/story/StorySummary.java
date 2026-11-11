package com.team2c.forklore.story;

import java.time.LocalDateTime;
import java.util.List;

/**
 * JSON shape returned for each story in a user's story list.
 *
 * @param role the user's relationship to the story: "owner", "editor" or "viewer"
 * @param tags the names of the story's tags, sorted alphabetically
 */
public record StorySummary(
        Long id,
        String title,
        String description,
        StoryStatus status,
        StoryVisibility visibility,
        Long ownerId,
        String role,
        List<String> tags,
        LocalDateTime updatedAt) {

    /** Builds a summary of {@code story} as seen by a user holding {@code role}. */
    static StorySummary of(Story story, String role) {
        return new StorySummary(story.getId(), story.getTitle(), story.getDescription(),
                story.getStatus(), story.getVisibility(), story.getOwnerId(), role,
                story.getTagNames(), story.getUpdatedAt());
    }
}
