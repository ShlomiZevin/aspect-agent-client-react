import { AgentProvider, ThemeProvider, UserProvider, ChatProvider } from '../context';
import { LanguageProvider } from '../context/LanguageContext';
import { AppLayout } from '../components/layout';
import { ChatContainer } from '../components/chat';
import { bigudConfig } from '../agents';
import { useDocumentMeta } from '../hooks';

export function BigudPage() {
  useDocumentMeta({
    title: bigudConfig.pageTitle,
    favicon: bigudConfig.favicon,
    description: bigudConfig.metaDescription,
  });

  return (
    <ThemeProvider storagePrefix={bigudConfig.storagePrefix}>
      <LanguageProvider storagePrefix={bigudConfig.storagePrefix}>
        <UserProvider storagePrefix={bigudConfig.storagePrefix} baseURL={bigudConfig.baseURL}>
          <AgentProvider config={bigudConfig}>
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
