import { AgentProvider, ThemeProvider, UserProvider, ChatProvider } from '../context';
import { LanguageProvider } from '../context/LanguageContext';
import { AppLayout } from '../components/layout';
import { ChatContainer } from '../components/chat';
import { idan2000Config } from '../agents';
import { useDocumentMeta } from '../hooks';

export function Idan2000Page() {
  useDocumentMeta({
    title: idan2000Config.pageTitle,
    favicon: idan2000Config.favicon,
    description: idan2000Config.metaDescription,
  });

  return (
    <ThemeProvider storagePrefix={idan2000Config.storagePrefix}>
      <LanguageProvider storagePrefix={idan2000Config.storagePrefix}>
        <UserProvider storagePrefix={idan2000Config.storagePrefix} baseURL={idan2000Config.baseURL}>
          <AgentProvider config={idan2000Config}>
            <ChatProvider>
              <AppLayout>
                <ChatContainer crewMode="tabs" crewPosition="right" />
              </AppLayout>
            </ChatProvider>
          </AgentProvider>
        </UserProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
