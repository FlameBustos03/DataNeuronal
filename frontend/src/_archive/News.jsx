import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { theme } from '../styles/theme';
import { Newspaper, TrendingUp, ExternalLink, Search } from 'lucide-react';

const NewsContainer = styled.div`
  padding: ${theme.spacing.lg};
  height: calc(100vh - 125px);
  overflow-y: auto;
`;

const Header = styled.div`
  margin-bottom: ${theme.spacing.lg};

  h1 {
    font-size: ${theme.fonts.size['3xl']};
    font-weight: ${theme.fonts.weight.bold};
    color: ${theme.colors.text};
    margin-bottom: ${theme.spacing.md};
    display: flex;
    align-items: center;
    gap: ${theme.spacing.md};
  }

  p {
    color: ${theme.colors.textSecondary};
    font-size: ${theme.fonts.size.base};
  }
`;

const SearchBar = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 24px;
  background: rgba(30, 144, 255, 0.08);
  border: 1px solid rgba(30, 144, 255, 0.2);
  border-radius: 12px;
  padding: 0 16px;
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  backdrop-filter: blur(10px);

  &:focus-within {
    border-color: rgba(30, 144, 255, 0.6);
    box-shadow: 0 0 0 4px rgba(30, 144, 255, 0.15), inset 0 1px 2px rgba(255, 255, 255, 0.05);
    background: rgba(30, 144, 255, 0.12);
  }

  input {
    flex: 1;
    background: transparent;
    border: none;
    color: rgba(224, 227, 255, 0.95);
    font-size: 14px;
    padding: 12px 0;
    outline: none;
    font-weight: 500;

    &::placeholder {
      color: rgba(154, 165, 193, 0.6);
    }
  }

  svg {
    color: rgba(30, 144, 255, 0.7);
    width: 18px;
    height: 18px;
    transition: color 0.3s;
  }

  &:focus-within svg {
    color: rgba(30, 144, 255, 1);
  }
`;

const NewsCard = styled.a`
  background: linear-gradient(135deg, rgba(30, 144, 255, 0.08), rgba(0, 212, 170, 0.05));
  border: 1px solid rgba(30, 144, 255, 0.2);
  border-radius: 14px;
  padding: 20px;
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  text-decoration: none;
  color: inherit;
  display: flex;
  flex-direction: column;
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: -100%;
    width: 100%;
    height: 100%;
    background: linear-gradient(90deg, transparent, rgba(30, 144, 255, 0.1), transparent);
    transition: left 0.5s;
  }

  &:hover {
    border-color: ${theme.colors.primary};
    transform: translateY(-4px);
    box-shadow: ${theme.shadows.lg};

    &::before {
      left: 100%;
    }
  }

  &:hover h3 {
    color: ${theme.colors.primary};
  }
`;

const NewsSource = styled.div`
  display: flex;
  align-items: center;
  gap: ${theme.spacing.sm};
  margin-bottom: ${theme.spacing.md};
  font-size: ${theme.fonts.size.sm};
  color: ${theme.colors.textSecondary};

  span {
    background: ${theme.colors.primary}20;
    color: ${theme.colors.primary};
    padding: 4px 8px;
    border-radius: ${theme.radius.sm};
    font-weight: 600;
    text-transform: uppercase;
    font-size: 11px;
  }
`;

const NewsTitle = styled.h3`
  font-size: ${theme.fonts.size.lg};
  font-weight: ${theme.fonts.weight.bold};
  margin-bottom: ${theme.spacing.md};
  color: ${theme.colors.text};
  transition: color ${theme.transitions.base};
  line-height: 1.4;
`;

const NewsDescription = styled.p`
  color: ${theme.colors.textSecondary};
  font-size: ${theme.fonts.size.sm};
  margin-bottom: ${theme.spacing.md};
  flex: 1;
  line-height: 1.5;
`;

const NewsFooter = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-top: 1px solid ${theme.colors.border};
  padding-top: ${theme.spacing.md};
  font-size: ${theme.fonts.size.xs};
  color: ${theme.colors.textMuted};

  a {
    display: flex;
    align-items: center;
    gap: ${theme.spacing.sm};
    color: ${theme.colors.primary};
    font-weight: 600;
    text-decoration: none;
    transition: gap ${theme.transitions.fast};

    &:hover {
      gap: ${theme.spacing.md};
    }
  }
`;

const LoadingContainer = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 400px;
  color: ${theme.colors.textSecondary};
  font-size: ${theme.fonts.size.lg};
`;

export const NewsSection = () => {
  const [news, setNews] = useState([]);
  const [filteredNews, setFilteredNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchNews();
  }, []);

  const fetchNews = async () => {
    try {
      setLoading(true);
      // Using NewsAPI - get your free key at https://newsapi.org
      const apiKey = 'demo'; // Replace with your actual API key
      const response = await fetch(
        `https://newsapi.org/v2/everything?q=cryptocurrency%20bitcoin%20forex%20trading&sortBy=publishedAt&language=es&apiKey=${apiKey}`
      );

      if (!response.ok) {
        // Fallback data si la API no responde
        setNews(generateMockNews());
      } else {
        const data = await response.json();
        setNews(data.articles.slice(0, 12));
      }
    } catch (error) {
      console.log('Using mock news data');
      setNews(generateMockNews());
    } finally {
      setLoading(false);
    }
  };

  const generateMockNews = () => [
    {
      id: 1,
      title: 'Bitcoin alcanza máximos históricos en medio de rally tecnológico',
      description: 'El precio de Bitcoin sigue una tendencia alcista fuerte, impulsado por adopción institucional y expectativas de mercado positivas.',
      source: 'CoinDesk',
      url: '#',
      publishedAt: new Date().toISOString(),
      imageUrl: 'https://via.placeholder.com/400x200?text=Bitcoin',
    },
    {
      id: 2,
      title: 'El dólar se fortalece contra monedas emergentes',
      description: 'Los indicadores económicos estadounidenses respaldan un dólar más fuerte, afectando pares de forex emergentes.',
      source: 'Reuters',
      url: '#',
      publishedAt: new Date().toISOString(),
      imageUrl: 'https://via.placeholder.com/400x200?text=USD',
    },
    {
      id: 3,
      title: 'Ethereum supera resistencia técnica clave en $3,500',
      description: 'Los analistas técnicos detectan un patrón alcista en el gráfico diario de Ethereum después de romper resistencia.',
      source: 'TradingView',
      url: '#',
      publishedAt: new Date().toISOString(),
      imageUrl: 'https://via.placeholder.com/400x200?text=Ethereum',
    },
    {
      id: 4,
      title: 'Petróleo avanza en sesión debido a tensiones geopolíticas',
      description: 'El petróleo crudo registra ganancias significativas tras reportes de tensión en regiones productoras clave.',
      source: 'Bloomberg',
      url: '#',
      publishedAt: new Date().toISOString(),
      imageUrl: 'https://via.placeholder.com/400x200?text=Oil',
    },
    {
      id: 5,
      title: 'Oro sigue siendo refugio seguro ante incertidumbre global',
      description: 'Los precios del oro se mantienen firmes mientras los inversores buscan protección ante volatilidad del mercado.',
      source: 'Financial Times',
      url: '#',
      publishedAt: new Date().toISOString(),
      imageUrl: 'https://via.placeholder.com/400x200?text=Gold',
    },
    {
      id: 6,
      title: 'Análisis: Las mejores oportunidades de trading en mayo',
      description: 'Expertos técnicos identifican configuraciones de trading prometedoras en los principales pares de divisas.',
      source: 'Seeking Alpha',
      url: '#',
      publishedAt: new Date().toISOString(),
      imageUrl: 'https://via.placeholder.com/400x200?text=Analysis',
    },
  ];

  useEffect(() => {
    const filtered = news.filter(
      (article) =>
        article.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        article.description.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredNews(filtered);
  }, [searchTerm, news]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  if (loading && news.length === 0) {
    return (
      <NewsContainer>
        <Header>
          <h1>
            <Newspaper size={28} />
            📰 Noticias & Mercado
          </h1>
        </Header>
        <LoadingContainer>Cargando noticias...</LoadingContainer>
      </NewsContainer>
    );
  }

  return (
    <NewsContainer>
      <Header>
        <h1>
          <Newspaper size={28} />
          📰 Noticias & Mercado
        </h1>
        <p>Mantente informado sobre los últimos movimientos del mercado financiero</p>
      </Header>

      <SearchBar>
        <Search />
        <input
          type="text"
          placeholder="Buscar noticias de bitcoin, forex, petróleo..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </SearchBar>

      <NewsGrid>
        {filteredNews.map((article) => (
          <NewsCard key={article.id} href={article.url} target="_blank" rel="noopener noreferrer">
            <NewsSource>
              <TrendingUp size={14} />
              <span>{article.source}</span>
            </NewsSource>

            <NewsTitle>{article.title}</NewsTitle>

            <NewsDescription>{article.description}</NewsDescription>

            <NewsFooter>
              <span>{formatDate(article.publishedAt)}</span>
              <a href={article.url} target="_blank" rel="noopener noreferrer">
                Leer más <ExternalLink size={14} />
              </a>
            </NewsFooter>
          </NewsCard>
        ))}
      </NewsGrid>
    </NewsContainer>
  );
};

export default NewsSection;
