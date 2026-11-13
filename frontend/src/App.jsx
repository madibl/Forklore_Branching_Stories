import { CssBaseline, ThemeProvider } from '@mui/material'
import {BrowserRouter, Route, Routes} from 'react-router'
import './App.css'
import { AuthProvider } from './auth/AuthContext'
import Home from './components/Home/Home'
import Login from './components/Login/Login'
import MyStories from './components/MyStories/MyStories'
import SignUp from './components/SignUp/SignUp'
import StoryGraphPage from './components/StoryGraph/StoryGraphPage'
import theme from './theme'

// This is the main app function that sets up the routing and authentication context.
function App() {

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/my-stories" element={<MyStories />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/stories/:storyId" element={<StoryGraphPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}

export default App
