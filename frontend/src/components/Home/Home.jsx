import { Button, Container, Stack, Typography } from '@mui/material'
import { Link as RouterLink } from 'react-router'

import logo from '../../assets/logo.png'
import { useAuth } from '../../auth/useAuth'
import Discovery from '../Discovery/Discovery'
import './Home.css'

/**
 * Home page. A logged-out visitor sees the logo, a short pitch and buttons to log in or create an
 * account. A logged-in user sees the discovery page.
 */
function Home() {
  const { user } = useAuth()

  if (user) {
    return <Discovery />
  }

  return (
    <Container maxWidth="sm" className="home-hero">
      <img src={logo} alt="ForkLore logo" className="home-logo" />
      <Typography variant="h3" component="h1" gutterBottom>
        Welcome to ForkLore
      </Typography>
      <Typography variant="h6" color="text.secondary" gutterBottom>
        Write branching stories, fork them, and let readers choose where the tale goes next.
      </Typography>
      <Stack direction="row" spacing={2} className="home-actions">
        <Button component={RouterLink} to="/login" variant="contained" size="large">
          Log in
        </Button>
        <Button component={RouterLink} to="/signup" variant="outlined" size="large">
          Create account
        </Button>
      </Stack>
    </Container>
  )
}

export default Home
