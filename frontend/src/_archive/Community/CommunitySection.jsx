import React, { useState } from 'react';
import styled from 'styled-components';
import { theme } from '../../styles/theme';
import { MessageSquare, Heart, Share2 } from 'lucide-react';

const CommunityContainer = styled.div`
  padding: ${theme.spacing.lg};
  height: calc(100vh - 125px);
  overflow-y: auto;
  display: grid;
  grid-template-columns: 1fr 300px;
  gap: ${theme.spacing.lg};

  @media (max-width: 1024px) {
    grid-template-columns: 1fr;
  }
`;

const Header = styled.div`
  grid-column: 1 / -1;
  margin-bottom: ${theme.spacing.md};

  h1 {
    font-size: ${theme.fonts.size['3xl']};
    font-weight: ${theme.fonts.weight.bold};
    color: ${theme.colors.text};
  }
`;

const PostsFeed = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${theme.spacing.md};
`;

const ComposerBox = styled.div`
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.08), rgba(0, 212, 170, 0.05));
  border: 1px solid rgba(30, 144, 255, 0.2);
  border-radius: 14px;
  padding: 20px;
  margin-bottom: 24px;
  backdrop-filter: blur(10px);
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);

  &:hover {
    border-color: rgba(30, 144, 255, 0.3);
    box-shadow: 0 8px 24px rgba(30, 144, 255, 0.15);
  }
`;

const ComposerHeader = styled.div`
  display: flex;
  gap: ${theme.spacing.md};
  align-items: center;
  margin-bottom: ${theme.spacing.lg};
`;

const Avatar = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: linear-gradient(135deg, #1e90ff, #00d4aa);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-weight: bold;
  box-shadow: 0 0 12px rgba(30, 144, 255, 0.5);
  flex-shrink: 0;
`;

const ComposerInput = styled.textarea`
  width: 100%;
  background: ${theme.colors.surfaceLight};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  padding: ${theme.spacing.lg};
  color: ${theme.colors.text};
  font-family: ${theme.fonts.family.primary};
  font-size: ${theme.fonts.size.base};
  resize: vertical;
  min-height: 80px;
  transition: all ${theme.transitions.fast};

  &::placeholder {
    color: ${theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${theme.colors.primary};
    box-shadow: 0 0 0 3px rgba(30, 144, 255, 0.1);
  }
`;

const ComposerFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: ${theme.spacing.md};
  margin-top: ${theme.spacing.lg};

  button {
    padding: ${theme.spacing.md} ${theme.spacing.xl};
    border: none;
    border-radius: ${theme.radius.md};
    cursor: pointer;
    font-weight: ${theme.fonts.weight.semibold};
    transition: all ${theme.transitions.fast};

    &.cancel {
      background: ${theme.colors.surface};
      color: ${theme.colors.textSecondary};
      border: 1px solid ${theme.colors.border};

      &:hover {
        background: ${theme.colors.surfaceLight};
      }
    }

    &.submit {
      background: ${theme.colors.primary};
      color: white;

      &:hover {
        background: ${theme.colors.primaryDark};
        transform: translateY(-2px);
      }
    }
  }
`;

const Post = styled.div`
  background: ${theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.lg};
  padding: ${theme.spacing.xl};
  transition: all ${theme.transitions.base};

  &:hover {
    border-color: ${theme.colors.primary};
    box-shadow: 0 0 20px rgba(30, 144, 255, 0.1);
  }
`;

const PostHeader = styled.div`
  display: flex;
  gap: ${theme.spacing.md};
  margin-bottom: ${theme.spacing.lg};
  align-items: flex-start;
`;

const PostAuthorInfo = styled.div`
  flex: 1;

  h4 {
    font-size: ${theme.fonts.size.base};
    font-weight: ${theme.fonts.weight.bold};
    color: ${theme.colors.text};
    display: flex;
    align-items: center;
    gap: ${theme.spacing.sm};
  }

  .handle {
    color: ${theme.colors.textMuted};
    font-size: ${theme.fonts.size.sm};
  }

  .time {
    color: ${theme.colors.textMuted};
    font-size: ${theme.fonts.size.sm};
  }

  .badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: rgba(255, 215, 0, 0.1);
    color: #ffd700;
    padding: 2px 6px;
    border-radius: 4px;
    font-size: ${theme.fonts.size.xs};
    margin-left: 4px;
  }
`;

const PostContent = styled.div`
  color: ${theme.colors.text};
  line-height: 1.6;
  margin-bottom: ${theme.spacing.lg};

  p {
    margin-bottom: ${theme.spacing.md};
  }
`;

const PostFooter = styled.div`
  display: flex;
  gap: ${theme.spacing.xl};
  padding-top: ${theme.spacing.lg};
  border-top: 1px solid ${theme.colors.border};

  button {
    display: flex;
    align-items: center;
    gap: ${theme.spacing.sm};
    background: none;
    border: none;
    color: ${theme.colors.textMuted};
    cursor: pointer;
    transition: all ${theme.transitions.fast};
    font-size: ${theme.fonts.size.sm};

    svg {
      width: 16px;
      height: 16px;
    }

    &:hover {
      color: ${theme.colors.primary};
    }

    &.liked {
      color: ${theme.colors.danger};
    }
  }
`;

const Sidebar = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${theme.spacing.lg};
`;

const SidebarCard = styled.div`
  background: ${theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.lg};
  padding: ${theme.spacing.lg};
`;

const SidebarTitle = styled.h3`
  font-size: ${theme.fonts.size.lg};
  font-weight: ${theme.fonts.weight.bold};
  color: ${theme.colors.text};
  margin-bottom: ${theme.spacing.lg};
`;

const TrendingItem = styled.div`
  padding: ${theme.spacing.md};
  cursor: pointer;
  border-radius: ${theme.radius.md};
  transition: all ${theme.transitions.fast};

  &:hover {
    background: ${theme.colors.surfaceLight};
  }

  .category {
    color: ${theme.colors.textMuted};
    font-size: ${theme.fonts.size.xs};
    text-transform: uppercase;
  }

  .title {
    font-weight: ${theme.fonts.weight.semibold};
    color: ${theme.colors.text};
    margin: 4px 0;
  }

  .volume {
    color: ${theme.colors.textMuted};
    font-size: ${theme.fonts.size.xs};
  }
`;

export const CommunitySection = () => {
  const [posts] = useState([
    {
      id: 1,
      author: 'Trader Pro',
      handle: '@traderpro',
      time: 'Hace 2h',
      isVerified: true,
      content:
        'El petróleo está mostrando resistencia en los 80 USD. Break over 85 sería muy bullish para las próximas semanas. 🛢️⬆️',
      likes: 342,
      comments: 28,
      shares: 45,
      liked: false,
    },
    {
      id: 2,
      author: 'Analista Cripto',
      handle: '@cryptoanalyst',
      time: 'Hace 4h',
      isVerified: true,
      content:
        'El USD Index está consolidando. Una ruptura por debajo de 100 podría abrir oportunidades en emergentes. Vigilar EUR/USD...',
      likes: 567,
      comments: 89,
      shares: 123,
      liked: false,
    },
  ]);

  const trending = [
    { category: 'Tendencia', title: '#OilGains', volume: '45.2K posts' },
    { category: 'Finanzas', title: 'Fed Rate Decision', volume: '128.9K posts' },
    { category: 'Cripto', title: '$DYDX', volume: '23.1K posts' },
  ];

  return (
    <CommunityContainer>
      <Header>
        <h1>👥 Comunidad de Traders</h1>
      </Header>

      <PostsFeed>
        <ComposerBox>
          <ComposerHeader>
            <Avatar>J</Avatar>
            <div style={{ flex: 1 }}>
              <strong style={{ color: theme.colors.text }}>Tu análisis</strong>
              <div style={{ color: theme.colors.textMuted, fontSize: theme.fonts.size.sm }}>
                @username
              </div>
            </div>
          </ComposerHeader>

          <ComposerInput placeholder="Comparte tu análisis, predicciones o ideas de trading..." />

          <ComposerFooter>
            <button className="cancel">Cancelar</button>
            <button className="submit">Publicar</button>
          </ComposerFooter>
        </ComposerBox>

        {posts.map((post) => (
          <Post key={post.id}>
            <PostHeader>
              <Avatar>
                {post.author
                  .split(' ')
                  .map((n) => n[0])
                  .join('')}
              </Avatar>
              <PostAuthorInfo>
                <h4>
                  {post.author}
                  {post.isVerified && <span className="badge">👑 Verificado</span>}
                </h4>
                <div className="handle">{post.handle}</div>
                <div className="time">{post.time}</div>
              </PostAuthorInfo>
            </PostHeader>

            <PostContent>
              <p>{post.content}</p>
            </PostContent>

            <PostFooter>
              <button className={post.liked ? 'liked' : ''}>
                <Heart /> {post.likes}
              </button>
              <button>
                <MessageSquare /> {post.comments}
              </button>
              <button>
                <Share2 /> {post.shares}
              </button>
            </PostFooter>
          </Post>
        ))}
      </PostsFeed>

      <Sidebar>
        <SidebarCard>
          <SidebarTitle>📈 Tendencias</SidebarTitle>
          {trending.map((item, idx) => (
            <TrendingItem key={idx}>
              <div className="category">{item.category}</div>
              <div className="title">{item.title}</div>
              <div className="volume">{item.volume}</div>
            </TrendingItem>
          ))}
        </SidebarCard>

        <SidebarCard>
          <SidebarTitle>👨‍💼 Top Traders</SidebarTitle>
          {[1, 2, 3].map((idx) => (
            <div key={idx} style={{ padding: theme.spacing.md, display: 'flex', gap: theme.spacing.md }}>
              <Avatar style={{ minWidth: '40px' }}>T{idx}</Avatar>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 'bold', color: theme.colors.text }}>Trader #{idx}</div>
                <div
                  style={{
                    fontSize: theme.fonts.size.sm,
                    color: theme.colors.textMuted,
                  }}
                >
                  Retorno: +{(12 + idx * 3).toFixed(1)}%
                </div>
              </div>
            </div>
          ))}
        </SidebarCard>
      </Sidebar>
    </CommunityContainer>
  );
};

export default CommunitySection;
