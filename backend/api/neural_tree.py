"""
Neural Tree Analyzer Module
Generates neural tree nodes and connections for visualization
"""

import numpy as np
from datetime import datetime
import json

class NeuralTreeAnalyzer:
    """Analyze market data and generate neural tree structure"""
    
    def __init__(self):
        self.assets = ['USD', 'Oil', 'Gold', 'Bitcoin', 'Ethereum', 'S&P500', 'EUR', 'GBP']
        self.correlations = {}
    
    def generate_nodes(self, num_layers=5, nodes_per_layer=8):
        """
        Generate neural tree nodes
        
        Args:
            num_layers: Number of layers in the tree
            nodes_per_layer: Nodes per layer
        
        Returns:
            list: Array of node objects
        """
        nodes = []
        node_id = 0
        
        # Root node (market state)
        nodes.append({
            'id': node_id,
            'label': 'Market State',
            'type': 'root',
            'layer': 0,
            'x': 0,
            'y': 0,
            'size': 50,
            'color': '#5B8CFF',
            'value': np.random.random()
        })
        node_id += 1
        
        # Generate layers
        for layer in range(1, num_layers):
            layer_angle_step = 360 / nodes_per_layer
            radius = 100 * layer
            
            for node_idx in range(nodes_per_layer):
                angle = (node_idx * layer_angle_step) * (np.pi / 180)
                
                # Add some randomness to position
                r = radius + np.random.uniform(-20, 20)
                x = r * np.cos(angle)
                y = r * np.sin(angle)
                
                # Assign asset type
                asset = self.assets[node_idx % len(self.assets)]
                
                nodes.append({
                    'id': node_id,
                    'label': f'{asset} - L{layer}',
                    'type': 'indicator' if layer % 2 == 0 else 'correlation',
                    'layer': layer,
                    'x': x,
                    'y': y,
                    'size': 30 - (layer * 2),
                    'color': self._get_color_by_type(layer),
                    'value': np.random.random(),
                    'asset': asset
                })
                node_id += 1
        
        return nodes
    
    def generate_connections(self, nodes=None, max_connections=None):
        """
        Generate connections between nodes
        
        Args:
            nodes: Array of nodes (if None, generates default nodes)
            max_connections: Maximum connections per node
        
        Returns:
            list: Array of connection objects
        """
        if nodes is None:
            nodes = self.generate_nodes()
        
        connections = []
        max_connections = max_connections or 3
        
        for i, node in enumerate(nodes):
            if node['type'] == 'root':
                # Connect root to all layer 1 nodes
                for other_node in nodes:
                    if other_node['layer'] == 1:
                        connections.append({
                            'source': node['id'],
                            'target': other_node['id'],
                            'strength': np.random.uniform(0.5, 1.0),
                            'correlation': np.random.uniform(-1, 1),
                            'type': 'primary'
                        })
            elif node['layer'] > 0:
                # Connect to nodes in adjacent layers
                for other_node in nodes:
                    if abs(other_node['layer'] - node['layer']) == 1:
                        distance = np.sqrt((node['x'] - other_node['x'])**2 + (node['y'] - other_node['y'])**2)
                        
                        # Connect to nearby nodes
                        if distance < 150 and len([c for c in connections if c['source'] == node['id']]) < max_connections:
                            correlation = np.random.uniform(-1, 1)
                            connections.append({
                                'source': node['id'],
                                'target': other_node['id'],
                                'strength': 1 / (1 + distance / 100),  # Inverse distance weighting
                                'correlation': correlation,
                                'type': 'secondary' if abs(correlation) < 0.5 else 'strong'
                            })
        
        return connections
    
    def calculate_correlation_matrix(self, data_dict):
        """
        Calculate correlation between different assets
        
        Args:
            data_dict: Dictionary with asset prices
        
        Returns:
            dict: Correlation matrix
        """
        try:
            import pandas as pd
            
            # Create DataFrame from data
            df = pd.DataFrame(data_dict)
            correlation = df.corr()
            
            self.correlations = correlation.to_dict()
            return self.correlations
        
        except Exception as e:
            print(f"Error calculating correlation: {str(e)}")
            return {}
    
    def get_node_importance(self, connections):
        """
        Calculate node importance based on connections
        
        Args:
            connections: Array of connection objects
        
        Returns:
            dict: Node importance scores
        """
        importance = {}
        
        for conn in connections:
            source_id = conn['source']
            target_id = conn['target']
            strength = conn['strength']
            
            importance[source_id] = importance.get(source_id, 0) + strength
            importance[target_id] = importance.get(target_id, 0) + strength
        
        # Normalize
        max_importance = max(importance.values()) if importance else 1
        for key in importance:
            importance[key] = importance[key] / max_importance
        
        return importance
    
    def _get_color_by_type(self, layer):
        """Get color based on layer type"""
        colors = {
            0: '#5B8CFF',  # Root — primary (structural, not sell)
            1: '#2962FF',  # Layer 1
            2: '#45B7D1',  # Layer 2
            3: '#FFA07A',  # Layer 3
            4: '#7E57C2',  # Layer 4 — violet (not buy green)
        }
        return colors.get(layer % 5, '#95A5A6')
    
    def generate_market_snapshot(self):
        """Generate a snapshot of market neural tree state"""
        nodes = self.generate_nodes()
        connections = self.generate_connections(nodes)
        importance = self.get_node_importance(connections)
        
        return {
            'timestamp': datetime.now().isoformat(),
            'nodes': nodes,
            'connections': connections,
            'importance': importance,
            'status': 'active'
        }
