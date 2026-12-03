import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OfferingVisual } from './OfferingVisual';

describe('offering visual', () => {
  it('uses an image when safe and falls back when it fails', () => {
    const { container } = render(
      <OfferingVisual imageUrl="https://example.com/pet.png" product={false} large />,
    );
    const image = container.querySelector('img');
    expect(image).toHaveAttribute('src', 'https://example.com/pet.png');
    fireEvent.error(image!);
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByText('Servicio')).toBeInTheDocument();
  });
  it('does not render unsafe image URLs', () => {
    const { container } = render(<OfferingVisual imageUrl="javascript:alert(1)" product />);
    expect(container.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByText('Producto')).toBeInTheDocument();
  });
});
