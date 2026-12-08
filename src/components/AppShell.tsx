import InsightsOutlinedIcon from '@mui/icons-material/InsightsOutlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined'
import StyleOutlinedIcon from '@mui/icons-material/StyleOutlined'
import TranslateOutlinedIcon from '@mui/icons-material/TranslateOutlined'
import { BottomNavigation, BottomNavigationAction, Box } from '@mui/material'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { usePreferences } from '../hooks/usePreferences.ts'

const tabs = [
  { label: 'Início', value: '/', icon: <MenuBookOutlinedIcon /> },
  { label: 'Vocabulário', value: '/vocabulary', icon: <TranslateOutlinedIcon /> },
  { label: 'FlashCards', value: '/flashcards', icon: <StyleOutlinedIcon /> },
  { label: 'Estatísticas', value: '/progress', icon: <InsightsOutlinedIcon /> },
  { label: 'Ajustes', value: '/settings', icon: <SettingsOutlinedIcon /> },
]

export function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const { preferences } = usePreferences()
  const current = tabs.some((tab) => tab.value === location.pathname) ? location.pathname : '/'
  const kindle = preferences.theme === 'kindle'

  return (
    <Box
      className="app-shell"
      sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', width: '100%', maxWidth: '100%' }}
    >
      <Box
        component="main"
        sx={{
          flex: 1,
          width: '100%',
          maxWidth: 920,
          mx: 'auto',
          minWidth: 0,
          pb: 'calc(72px + env(safe-area-inset-bottom))',
        }}
      >
        <Outlet />
      </Box>
      <BottomNavigation
        value={current}
        onChange={(_, value: string) => navigate(value)}
        showLabels
        sx={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 20,
          width: '100%',
          maxWidth: '100%',
          overflow: 'hidden',
          borderTop: '1px solid',
          borderColor: 'divider',
          bgcolor: kindle ? '#efece4' : 'background.paper',
          backgroundImage: 'none',
          backdropFilter: kindle ? 'none' : 'blur(10px)',
          pb: 'env(safe-area-inset-bottom)',
          height: 'calc(56px + env(safe-area-inset-bottom))',
          '& .MuiBottomNavigationAction-root': {
            minWidth: 0,
            maxWidth: 'none',
            flex: '1 1 0',
            px: 0.25,
          },
          '& .MuiBottomNavigationAction-label': {
            fontSize: '0.62rem',
            lineHeight: 1.15,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            width: '100%',
            '&.Mui-selected': { fontSize: '0.62rem' },
          },
        }}
      >
        {tabs.map((tab) => (
          <BottomNavigationAction key={tab.value} label={tab.label} value={tab.value} icon={tab.icon} />
        ))}
      </BottomNavigation>
    </Box>
  )
}
