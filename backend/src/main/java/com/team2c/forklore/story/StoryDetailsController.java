package com.team2c.forklore.story;

import com.team2c.forklore.auth.CurrentUser;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST endpoint for reading one story, under {@code /api/stories/{storyId}}. */
@RestController
@RequestMapping("/api/stories/{storyId}")
public class StoryDetailsController {

    /**
     * JSON body returned for one story. {@code startNodeId} is null until the opening chapter
     * has been created. {@code tags} are the tag names, sorted alphabetically.
     */
    public record StoryDetails(Long id, String title, String description, StoryStatus status,
            StoryVisibility visibility, Long ownerId, Long startNodeId, List<String> tags,
            LocalDateTime updatedAt) {

        /** Copies a saved story into the JSON shape returned to the client. */
        static StoryDetails of(Story story) {
            return new StoryDetails(story.getId(), story.getTitle(), story.getDescription(),
                    story.getStatus(), story.getVisibility(), story.getOwnerId(),
                    story.getStartNodeId(), story.getTagNames(), story.getUpdatedAt());
        }
    }

    private final StoryService storyService;
    private final CurrentUser currentUser;

    /**
     * Creates the controller. Spring supplies the argument automatically.
     *
     * @param storyService the service used to find the story
     * @param currentUser the service used to find the current user
     */
    public StoryDetailsController(StoryService storyService, CurrentUser currentUser) {
        this.storyService = storyService;
        this.currentUser = currentUser;
    }

    /**
     * Loads one story so the story page can show its title and find its opening chapter.
     *
     * @param storyId the story's id
     * @param jwt the current user's JWT, or null if the user is not logged in
     * @return 200 with the story, or 404 if no story has that id
     * @throws ResponseStatusException with 403 if the user cannot read a private story
     */
    @GetMapping
    public ResponseEntity<StoryDetails> getStory(@PathVariable Long storyId,
            @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(StoryDetails.of(
                storyService.findById(storyId, currentUser.requireId(jwt))));
    }
}
