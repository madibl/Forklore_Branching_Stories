package com.team2c.forklore.story;

import com.team2c.forklore.auth.CurrentUser;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** REST endpoints for stories, under {@code /api/users/{userId}/stories}. */
@RestController
@RequestMapping("/api/users/{userId}/stories")
public class StoryController {

    /**
     * JSON body sent by the client when creating a story.
     *
     * @param visibility who can find the story; defaults to private when omitted
     */
    public record CreateStoryRequest(String title, String description, StoryVisibility visibility) {
    }

    /** JSON body sent by the client when editing a story. All three fields are replaced. */
    public record UpdateStoryRequest(String title, String description, StoryStatus status) {
    }

    /** JSON body sent by the client when setting a story's tags. */
    public record SetTagsRequest(List<String> tags) {
    }

    private final StoryService storyService;
    private final CurrentUser currentUser;

    /**
     * Creates the controller. Spring supplies both arguments automatically.
     *
     * @param storyService the service that performs story operations
     */
    public StoryController(StoryService storyService, CurrentUser currentUser) {
        this.storyService = storyService;
        this.currentUser = currentUser;
    }

    /**
     * Lists every story a user is part of, as owner or as collaborator, newest update first.
     * A story appears once; if the user is both owner and collaborator, the role is "owner".
     *
     * @param userId the id of the user
     * @return the user's stories, possibly empty
     * @throws ResponseStatusException with 403 if the route user differs from the caller, or 404
     *     if no user has that id
     */
    @GetMapping
    public List<StorySummary> listForUser(@PathVariable Long userId,
            @AuthenticationPrincipal Jwt jwt) {
        return storyService.listForUser(currentUser.requireMatchingId(userId, jwt));
    }

    /**
     * Creates a draft story owned by the user.
     *
     * @param userId the id of the owner
     * @param request the title, optional description and optional visibility
     * @return the new story, as seen by its owner
     * @throws ResponseStatusException with 403 if the route user differs from the caller, 404 if
     *     no user has that id, or 400 if the title is missing, blank or longer than 1000 characters
     */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public StorySummary create(@PathVariable Long userId, @RequestBody CreateStoryRequest request,
            @AuthenticationPrincipal Jwt jwt) {
        return storyService.create(currentUser.requireMatchingId(userId, jwt), request.title(), request.description(),
                request.visibility());
    }

    /**
     * Edits a story's title, description and status. Only the owner and editors may do this.
     *
     * @param userId the user making the change
     * @param storyId the story to change
     * @param request the new title, description and status
     * @return the updated story, as seen by the user
     * @throws ResponseStatusException with 404 if the user or story does not exist, 403 if the user
     *     is not the owner or an editor, or 400 if the title is blank or too long or the status is missing
     */
    @PutMapping("/{storyId}")
    public StorySummary update(@PathVariable Long userId, @PathVariable Long storyId,
            @RequestBody UpdateStoryRequest request, @AuthenticationPrincipal Jwt jwt) {
        return storyService.update(currentUser.requireMatchingId(userId, jwt), storyId,
                request.title(), request.description(),
                request.status());
    }

    /**
     * Replaces the tags on a story. Only the owner and editors may do this, and only existing
     * tags can be used.
     *
     * @param userId the user making the change
     * @param storyId the story to change
     * @param request the names of the tags the story should have afterwards
     * @return the updated story, as seen by the user
     * @throws ResponseStatusException with 404 if the user or story does not exist, 403 if the
     *     user is not the owner or an editor, or 400 if a tag does not exist
     */
    @PutMapping("/{storyId}/tags")
    public StorySummary setTags(@PathVariable Long userId, @PathVariable Long storyId,
            @RequestBody SetTagsRequest request, @AuthenticationPrincipal Jwt jwt) {
        return storyService.setTags(currentUser.requireMatchingId(userId, jwt), storyId,
                request.tags());
    }

}
