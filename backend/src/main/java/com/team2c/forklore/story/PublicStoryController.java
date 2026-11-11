package com.team2c.forklore.story;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** REST endpoint for discovering public stories, under {@code /api/stories}. */
@RestController
@RequestMapping("/api/stories")
public class PublicStoryController {

    private final PublicStoryService publicStoryService;

    /**
     * Creates the controller. Spring supplies the argument automatically.
     *
     * @param publicStoryService the service that lists public stories
     */
    public PublicStoryController(PublicStoryService publicStoryService) {
        this.publicStoryService = publicStoryService;
    }

    /**
     * Browses and searches public, published stories, newest first. Private, unlisted, draft
     * and archived stories never appear, even to their owners. Chapter content is not included.
     *
     * <p>{@code q} and {@code tags} are optional and can be combined with each other and with
     * paging. A story must have <b>all</b> of the given tags to match, so adding a tag narrows
     * the results.
     *
     * @param q text to find in the title or description, ignoring case
     * @param tags one or more tag names, repeated ({@code tags=a&tags=b}) or comma separated;
     *     a story must have every one of them
     * @param page the zero-based page number; defaults to 0
     * @param size the page size; defaults to 20 and is shortened to at most 50
     * @return one page of stories with id, title, description, owner username, tags and
     *     updatedAt
     * @throws ResponseStatusException with 401 if the caller is not logged in, or 400 if page
     *     is negative or size is below 1
     */
    @GetMapping
    public StoryCardPage browse(@RequestParam(required = false) String q,
            @RequestParam(required = false) List<String> tags,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return publicStoryService.browse(q, tags, page, size);
    }
}
