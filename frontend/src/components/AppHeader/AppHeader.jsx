import { Box, Button, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { Link as RouterLink, useLocation } from 'react-router'

import logo from '../../assets/logo.png'
import UserMenu from '../UserMenu/UserMenu'
import '../Home/Home.css'

// The header never fades below this, so the user icon stays easy to find
const MIN_HEADER_OPACITY = 0.3
// Number of pixels of scrolling over which the header fades out
const HEADER_FADE_DISTANCE = 300

/**
 * Banner shown at the top of the pages a logged-in user browses. The logo and a "Discover" button
 * lead to the discovery page, "My stories" leads to the stories the user owns or edits, and the
 * user menu sits at the end. The banner stays at the top of the page and fades as the page
 * scrolls; CSS brings it back to full strength while the pointer is over it.
 *
 * @param title the page heading shown next to the logo
 * @param subtitle the line of text under the heading
 * @param children extra actions, such as a create button, shown before the navigation buttons
 */
function AppHeader({ title, subtitle, children }) {
  const { pathname } = useLocation()
  // How visible the banner is, from 1 at the top of the page down to MIN_HEADER_OPACITY
  const [headerOpacity, setHeaderOpacity] = useState(1)

  // Fades the banner as the user scrolls down
  useEffect(() => {
    const handleScroll = () => {
      setHeaderOpacity(Math.max(MIN_HEADER_OPACITY, 1 - window.scrollY / HEADER_FADE_DISTANCE))
    }
    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <Box className="home-banner" style={{ '--header-opacity': headerOpacity }}>
      <Box className="home-banner-text">
        <RouterLink to="/" aria-label="ForkLore discovery">
          <img src={logo} alt="" className="home-logo-small" />
        </RouterLink>
        <Box>
          <Typography variant="h4" component="h1" className="home-welcome">
            {title}
          </Typography>
          {subtitle && <Typography className="home-subtitle">{subtitle}</Typography>}
        </Box>
      </Box>
      <Box className="home-banner-actions">
        {children}
        <Button
          component={RouterLink}
          to="/"
          className="home-create"
          aria-current={pathname === '/' ? 'page' : undefined}
        >
          Discover
        </Button>
        <Button
          component={RouterLink}
          to="/my-stories"
          className="home-create"
          aria-current={pathname === '/my-stories' ? 'page' : undefined}
        >
          My stories
        </Button>
        <UserMenu />
      </Box>
    </Box>
  )
}

export default AppHeader
